CLASS zyupi_sd_cl_packcust DEFINITION
  PUBLIC
  INHERITING FROM zyupi_sd_cl_abstract_cii
  FINAL
  CREATE PUBLIC .

  PUBLIC SECTION.
    TYPES : BEGIN OF ty_plc,
              qtyincarton TYPE i_deliverydocumentitem-originaldeliveryquantity,
              product     TYPE matnr,
              productdesc TYPE string,
              packing     TYPE zyupi_sd_t_insth-packing,
              proddate    TYPE string,
              expdate     TYPE string,
              grossweight TYPE meng15,
              netweight   TYPE meng15,
            END OF ty_plc.

    TYPES : ty_head  TYPE STRUCTURE FOR READ RESULT zyupi_sd_r_hcii,
            ctt_item TYPE TABLE FOR READ RESULT zyupi_sd_r_icii,
            ctt_plc  TYPE STANDARD TABLE OF ty_plc.

    CLASS-DATA : gs_sum         TYPE zbp_yupi_sd_r_hcii=>ty_sum,
                 gt_plc         TYPE ctt_plc,
                 gv_attachmentm TYPE xstring,
                 gv_attachmentk TYPE xstring,
                 gv_message     TYPE string.

    CLASS-METHODS getitempackcust IMPORTING is_hcii       TYPE ty_head
                                            it_icii       TYPE ctt_item
                                            is_headerform TYPE zbp_yupi_sd_r_hcii=>ty_headerform.

  PROTECTED SECTION.
  PRIVATE SECTION.
    CLASS-METHODS preparexmlmerah IMPORTING is_headerform TYPE zbp_yupi_sd_r_hcii=>ty_headerform.
    CLASS-METHODS preparexmlkuning IMPORTING is_headerform TYPE zbp_yupi_sd_r_hcii=>ty_headerform.
ENDCLASS.



CLASS zyupi_sd_cl_packcust IMPLEMENTATION.
  METHOD getitempackcust.
    DATA : ls_plc TYPE ty_plc.
    DATA(lv_cust_country) = CONV string( is_hcii-zshiptoparty ).
    SHIFT lv_cust_country LEFT DELETING LEADING '0'.

    IF it_icii IS NOT INITIAL.
      SELECT a~deliverydocument, a~deliverydocumentitem, a~product,
             a~manufacturedate, a~shelflifeexpirationdate, a~originaldeliveryquantity,
             a~yy1_zitemgrossweight_dli, a~yy1_zitemnetweight_dli,
             b~packing
       FROM i_deliverydocumentitem WITH PRIVILEGED ACCESS AS a
       LEFT JOIN zyupi_sd_t_insth AS b ON b~material = a~product
                                      AND b~cust_country = @lv_cust_country
       FOR ALL ENTRIES IN @it_icii
       WHERE a~deliverydocument = @it_icii-zdelivery_number
        AND a~deliverydocumentitem = @it_icii-zdelivery_item
      INTO TABLE @DATA(lt_data).

      IF lt_data IS NOT INITIAL.
        DATA(lt_data_product) = lt_data.
        SORT lt_data_product BY product manufacturedate shelflifeexpirationdate.
        DELETE ADJACENT DUPLICATES FROM lt_data_product COMPARING product manufacturedate shelflifeexpirationdate.

        LOOP AT lt_data_product INTO DATA(ls_data_product).
          CLEAR : ls_plc.
          ls_plc-qtyincarton = REDUCE #(
            INIT q TYPE ty_plc-qtyincarton
            FOR item IN lt_data
            WHERE ( product = ls_data_product-product
                AND manufacturedate = ls_data_product-manufacturedate
                AND shelflifeexpirationdate = ls_data_product-shelflifeexpirationdate )
            NEXT q = q + item-originaldeliveryquantity
          ).

          ls_plc-product = ls_data_product-product.
          READ TABLE it_icii INTO DATA(ls_temp_icii) WITH KEY zproduct = ls_plc-product.
          IF sy-subrc = 0.
            ls_plc-productdesc = ls_temp_icii-zproduct_desc.
          ENDIF.
          ls_plc-packing = ls_data_product-packing.
          IF ls_data_product-manufacturedate IS NOT INITIAL.
            ls_plc-proddate = |{ ls_data_product-manufacturedate+4(2) }/{ ls_data_product-manufacturedate+6(2) }/{ ls_data_product-manufacturedate+0(4) }|.
          ELSE.
            ls_plc-proddate = ''.
          ENDIF.
          IF ls_data_product-shelflifeexpirationdate IS NOT INITIAL.
            ls_plc-expdate = |{ ls_data_product-shelflifeexpirationdate+4(2) }/{ ls_data_product-shelflifeexpirationdate+6(2) }/{ ls_data_product-shelflifeexpirationdate+0(4) }|.
          ELSE.
            ls_plc-expdate = ''.
          ENDIF.
*          ls_plc-grossweight = ls_data_product-yy1_zitemgrossweight_dli.
          ls_plc-grossweight = REDUCE #(
            INIT r TYPE ty_plc-grossweight
            FOR item IN lt_data
            WHERE ( product = ls_data_product-product
                AND manufacturedate = ls_data_product-manufacturedate
                AND shelflifeexpirationdate = ls_data_product-shelflifeexpirationdate )
            NEXT r = r + item-yy1_zitemgrossweight_dli
          ).

*          ls_plc-netweight = ls_data_product-yy1_zitemnetweight_dli.
          ls_plc-netweight = REDUCE #(
            INIT s TYPE ty_plc-netweight
            FOR item IN lt_data
            WHERE ( product = ls_data_product-product
                AND manufacturedate = ls_data_product-manufacturedate
                AND shelflifeexpirationdate = ls_data_product-shelflifeexpirationdate )
            NEXT s = s + item-yy1_zitemnetweight_dli
          ).

          gs_sum-totalqtycarton = gs_sum-totalqtycarton + ls_plc-qtyincarton.
          gs_sum-totalgrossweight = gs_sum-totalgrossweight + ls_plc-grossweight.
          gs_sum-totalnetweight = gs_sum-totalnetweight + ls_plc-netweight.
          APPEND ls_plc TO gt_plc.
        ENDLOOP.
        preparexmlmerah( is_headerform = is_headerform ).
        preparexmlkuning( is_headerform = is_headerform ).
      ENDIF.
    ENDIF.

  ENDMETHOD.

  METHOD preparexmlmerah.
    DATA : lo_writer        TYPE REF TO if_sxml_writer,
           lo_string_writer TYPE REF TO cl_sxml_string_writer,
           lv_xstring       TYPE xstring,
           lv_base64        TYPE string,
           lv_xml_data      TYPE string,
           lv_count         TYPE i.


    lo_writer = cl_sxml_string_writer=>create( ).

    "================ Header ================"
    lo_writer->open_element( name = 'Form' ).
    lo_writer->open_element( name = 'HeaderNode' ).

    lo_writer->open_element( name = 'CommercialInvoice' ).
    lo_writer->write_value( |{ is_headerform-docno }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'CommercialInvoiceDate' ).
    lo_writer->write_value( |{ is_headerform-docdate }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'Container' ).
    lo_writer->write_value( |{ is_headerform-contype }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'ConSealTara' ).
    lo_writer->write_value( |{ is_headerform-consealtara }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'ponumber' ).
    lo_writer->write_value( |{ is_headerform-ponumber }| ).
    lo_writer->close_element( ).

    "sold
    lo_writer->open_element( name = 'soldname' ).
    lo_writer->write_value( |{ is_headerform-soldname }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldprefix1' ).
    lo_writer->write_value( |{ is_headerform-soldprefix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldprefix2' ).
    lo_writer->write_value( |{ is_headerform-soldprefix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldstreet' ).
    lo_writer->write_value( |{ is_headerform-soldstreet }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldpsuffix1' ).
    lo_writer->write_value( |{ is_headerform-soldsuffix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldpsuffix2' ).
    lo_writer->write_value( |{ is_headerform-soldsuffix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldpostal' ).
    lo_writer->write_value( |{ is_headerform-soldpostal }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldcity' ).
    lo_writer->write_value( |{ is_headerform-soldcity }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldcountry' ).
    lo_writer->write_value( |{ is_headerform-soldcountry }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldphone' ).
    lo_writer->write_value( |{ is_headerform-soldphone }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldfax' ).
    lo_writer->write_value( |{ is_headerform-soldfax }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldattn' ).
    lo_writer->write_value( |{ is_headerform-soldattn }| ).
    lo_writer->close_element( ).

    "ship
    lo_writer->open_element( name = 'shipname' ).
    lo_writer->write_value( |{ is_headerform-shipname }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipprefix1' ).
    lo_writer->write_value( |{ is_headerform-shipprefix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipprefix2' ).
    lo_writer->write_value( |{ is_headerform-shipprefix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipstreet' ).
    lo_writer->write_value( |{ is_headerform-shipstreet }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shippsuffix1' ).
    lo_writer->write_value( |{ is_headerform-shipsuffix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shippsuffix2' ).
    lo_writer->write_value( |{ is_headerform-shipsuffix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shippostal' ).
    lo_writer->write_value( |{ is_headerform-shippostal }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipcity' ).
    lo_writer->write_value( |{ is_headerform-shipcity }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipcountry' ).
    lo_writer->write_value( |{ is_headerform-shipcountry }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipphone' ).
    lo_writer->write_value( |{ is_headerform-shipphone }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipfax' ).
    lo_writer->write_value( |{ is_headerform-shipfax }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipattn' ).
    lo_writer->write_value( |{ is_headerform-shipattn }| ).
    lo_writer->close_element( ).

    "terms
    lo_writer->open_element( name = 'totalqtycarton' ).
    lo_writer->write_value( |{ gs_sum-totalqtycarton }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'totalgrossweight' ).
    lo_writer->write_value( |{ gs_sum-totalgrossweight }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'totalnetweight' ).
    lo_writer->write_value( |{ gs_sum-totalnetweight }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'currency' ).
    lo_writer->write_value( |{ gs_sum-currency }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipterms' ).
    lo_writer->write_value( |{ is_headerform-shipterms }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'payterms' ).
    lo_writer->write_value( |{ is_headerform-payterms }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'headernote' ).
    lo_writer->write_value( |{ is_headerform-headernote }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'footernote' ).
    lo_writer->write_value( |{ is_headerform-footernote }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'footernotepl' ).
    lo_writer->write_value( |{ is_headerform-footernotepl }| ).
    lo_writer->close_element( ).

    "Items
    lo_writer->open_element( name = 'ItemNode' ).

    lv_count = 0.
    LOOP AT gt_plc INTO DATA(ls_inputplc).
      lv_count += 1.

      lo_writer->open_element( name = 'Item' ).

      lo_writer->open_element( name = 'NoItems' ).
      lo_writer->write_value( |{ lv_count }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'qtyincarton' ).
      lo_writer->write_value( |{ ls_inputplc-qtyincarton }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'product' ).
      lo_writer->write_value( |{ ls_inputplc-product }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'productdesc' ).
      lo_writer->write_value( |{ ls_inputplc-productdesc }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'packing' ).
      lo_writer->write_value( |{ ls_inputplc-packing }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'proddate' ).
      lo_writer->write_value( |{ ls_inputplc-proddate }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'expdate' ).
      lo_writer->write_value( |{ ls_inputplc-expdate }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'grossweight' ).
      lo_writer->write_value( |{ ls_inputplc-grossweight }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'netweight' ).
      lo_writer->write_value( |{ ls_inputplc-netweight }| ).
      lo_writer->close_element( ).

      lo_writer->close_element( ). " item
    ENDLOOP.
    lo_writer->close_element( ). " items

    lo_writer->close_element( ). " labelform
    lo_writer->close_element( ). " form1

    "Output xml -> Jadikan method global biar ga ditulis beulang
    lo_string_writer ?= lo_writer.
    lv_xstring = lo_string_writer->get_output( ).

    lv_base64 = cl_web_http_utility=>encode_x_base64( lv_xstring ).
    lv_xml_data = lv_base64.

    generate_pdf(
      EXPORTING
        iv_xml_data     = lv_base64
        iv_xdp_template = 'ZYUPI_SD_F_INT_PACKINGCUSTM_V1/ZYUPI_SD_T_INT_PACKCUSTM_V1'
      IMPORTING
        ev_pdf_xstring  = gv_attachmentm
        ev_message      = gv_message
    ).
  ENDMETHOD.
  METHOD preparexmlkuning.
    DATA : lo_writer        TYPE REF TO if_sxml_writer,
           lo_string_writer TYPE REF TO cl_sxml_string_writer,
           lv_xstring       TYPE xstring,
           lv_base64        TYPE string,
           lv_xml_data      TYPE string,
           lv_count         TYPE i.


    lo_writer = cl_sxml_string_writer=>create( ).

    "================ Header ================"
    lo_writer->open_element( name = 'Form' ).
    lo_writer->open_element( name = 'HeaderNode' ).

    lo_writer->open_element( name = 'CommercialInvoice' ).
    lo_writer->write_value( |{ is_headerform-docnoint }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'CommercialInvoiceDate' ).
    lo_writer->write_value( |{ is_headerform-docdate }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'Container' ).
    lo_writer->write_value( |{ is_headerform-contype }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'ConSealTara' ).
    lo_writer->write_value( |{ is_headerform-consealtara }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'ponumber' ).
    lo_writer->write_value( |{ is_headerform-ponumber }| ).
    lo_writer->close_element( ).

    "sold
    lo_writer->open_element( name = 'soldname' ).
    lo_writer->write_value( |{ is_headerform-soldname }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldprefix1' ).
    lo_writer->write_value( |{ is_headerform-soldprefix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldprefix2' ).
    lo_writer->write_value( |{ is_headerform-soldprefix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldstreet' ).
    lo_writer->write_value( |{ is_headerform-soldstreet }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldpsuffix1' ).
    lo_writer->write_value( |{ is_headerform-soldsuffix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldpsuffix2' ).
    lo_writer->write_value( |{ is_headerform-soldsuffix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldpostal' ).
    lo_writer->write_value( |{ is_headerform-soldpostal }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldcity' ).
    lo_writer->write_value( |{ is_headerform-soldcity }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldcountry' ).
    lo_writer->write_value( |{ is_headerform-soldcountry }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldphone' ).
    lo_writer->write_value( |{ is_headerform-soldphone }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldfax' ).
    lo_writer->write_value( |{ is_headerform-soldfax }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'soldattn' ).
    lo_writer->write_value( |{ is_headerform-soldattn }| ).
    lo_writer->close_element( ).

    "ship
    lo_writer->open_element( name = 'shipname' ).
    lo_writer->write_value( |{ is_headerform-shipname }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipprefix1' ).
    lo_writer->write_value( |{ is_headerform-shipprefix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipprefix2' ).
    lo_writer->write_value( |{ is_headerform-shipprefix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipstreet' ).
    lo_writer->write_value( |{ is_headerform-shipstreet }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shippsuffix1' ).
    lo_writer->write_value( |{ is_headerform-shipsuffix1 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shippsuffix2' ).
    lo_writer->write_value( |{ is_headerform-shipsuffix2 }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shippostal' ).
    lo_writer->write_value( |{ is_headerform-shippostal }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipcity' ).
    lo_writer->write_value( |{ is_headerform-shipcity }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipcountry' ).
    lo_writer->write_value( |{ is_headerform-shipcountry }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipphone' ).
    lo_writer->write_value( |{ is_headerform-shipphone }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipfax' ).
    lo_writer->write_value( |{ is_headerform-shipfax }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipattn' ).
    lo_writer->write_value( |{ is_headerform-shipattn }| ).
    lo_writer->close_element( ).

    "terms
    lo_writer->open_element( name = 'totalqtycarton' ).
    lo_writer->write_value( |{ gs_sum-totalqtycarton }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'totalgrossweight' ).
    lo_writer->write_value( |{ gs_sum-totalgrossweight }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'totalnetweight' ).
    lo_writer->write_value( |{ gs_sum-totalnetweight }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'currency' ).
    lo_writer->write_value( |{ gs_sum-currency }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'shipterms' ).
    lo_writer->write_value( |{ is_headerform-shipterms }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'payterms' ).
    lo_writer->write_value( |{ is_headerform-payterms }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'headernote' ).
    lo_writer->write_value( |{ is_headerform-headernote }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'footernote' ).
    lo_writer->write_value( |{ is_headerform-footernote }| ).
    lo_writer->close_element( ).

    lo_writer->open_element( name = 'footernotepl' ).
    lo_writer->write_value( |{ is_headerform-footernotepl }| ).
    lo_writer->close_element( ).

    "Items
    lo_writer->open_element( name = 'ItemNode' ).

    lv_count = 0.
    LOOP AT gt_plc INTO DATA(ls_inputplc).
      lv_count += 1.

      lo_writer->open_element( name = 'Item' ).

      lo_writer->open_element( name = 'NoItems' ).
      lo_writer->write_value( |{ lv_count }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'qtyincarton' ).
      lo_writer->write_value( |{ ls_inputplc-qtyincarton }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'product' ).
      lo_writer->write_value( |{ ls_inputplc-product }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'productdesc' ).
      lo_writer->write_value( |{ ls_inputplc-productdesc }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'packing' ).
      lo_writer->write_value( |{ ls_inputplc-packing }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'proddate' ).
      lo_writer->write_value( |{ ls_inputplc-proddate }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'expdate' ).
      lo_writer->write_value( |{ ls_inputplc-expdate }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'grossweight' ).
      lo_writer->write_value( |{ ls_inputplc-grossweight }| ).
      lo_writer->close_element( ).

      lo_writer->open_element( name = 'netweight' ).
      lo_writer->write_value( |{ ls_inputplc-netweight }| ).
      lo_writer->close_element( ).

      lo_writer->close_element( ). " item
    ENDLOOP.
    lo_writer->close_element( ). " items

    lo_writer->close_element( ). " labelform
    lo_writer->close_element( ). " form1

    "Output xml -> Jadikan method global biar ga ditulis beulang
    lo_string_writer ?= lo_writer.
    lv_xstring = lo_string_writer->get_output( ).

    lv_base64 = cl_web_http_utility=>encode_x_base64( lv_xstring ).
    lv_xml_data = lv_base64.

    generate_pdf(
      EXPORTING
        iv_xml_data     = lv_base64
        iv_xdp_template = 'ZYUPI_SD_F_INT_PACKINGCUSTK_V1/ZYUPI_SD_T_INT_PACKCUSTK_V1'
      IMPORTING
        ev_pdf_xstring  = gv_attachmentk
        ev_message      = gv_message
    ).
  ENDMETHOD.

ENDCLASS.