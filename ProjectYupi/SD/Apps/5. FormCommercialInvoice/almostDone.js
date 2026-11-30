sap.ui.define([
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/Fragment",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (MessageToast, MessageBox, Fragment, JSONModel, Filter, FilterOperator) {
    "use strict";

    var _oDialog = null;
    var _oTargetContext = null;
    var _oODataModel = null;
    var _oEditFlow = null;

    var FALLBACK_SERVICE_NAMESPACE = "com.sap.gateway.srvd.ztest_sd_ui_cominv.v0001";

    function _getServiceNamespace(oModel) {
        try {
            var oMetaModel = oModel && oModel.getMetaModel && oModel.getMetaModel();
            var oMetaData = oMetaModel && oMetaModel.getData && oMetaModel.getData();
            if (oMetaData) {
                var aKeys = Object.keys(oMetaData);
                for (var i = 0; i < aKeys.length; i++) {
                    var sKey = aKeys[i];
                    if (sKey && sKey.indexOf(".") > -1 && !sKey.startsWith("$")) {
                        return sKey.substring(0, sKey.lastIndexOf("."));
                    }
                }
            }
        } catch (e) {
            // Gunakan fallback jika tidak terbaca dari MetaModel
        }
        return FALLBACK_SERVICE_NAMESPACE;
    }

    function _safeStr(vVal) {
        return vVal === null || vVal === undefined ? "" : String(vVal);
    }

    function _toNumber(vVal) {
        var nNum = Number(vVal);
        return isNaN(nNum) ? 0 : nNum;
    }

    function _formatDats(vDate) {
        if (!vDate) {
            return "";
        }
        var oDate = vDate instanceof Date ? vDate : new Date(vDate);
        if (isNaN(oDate.getTime())) {
            return "";
        }
        var sYear = String(oDate.getFullYear());
        var sMonth = String(oDate.getMonth() + 1).padStart(2, "0");
        var sDay = String(oDate.getDate()).padStart(2, "0");
        return sYear + "-" + sMonth + "-" + sDay;
    }

    function _toNumc4(iIndex) {
        return String((iIndex + 1) * 10).padStart(4, "0");
    }

    function _buildDeepHeaderParameter(oData) {
        var sDocIndo = _safeStr(oData.zdoc_number_ci_indo).trim();
        var aItems = Array.isArray(oData.items) ? oData.items : [];

        var aDeepItems = aItems.map(function (oItem, iIdx) {
            return {
                zdoc_number_ci_indo: sDocIndo,
                zdoc_number_ci_indo_item: _toNumc4(iIdx),
                zdelivery_number: _safeStr(oItem.Delivery).trim(),
                zdelivery_item: _safeStr(oItem.DeliveryItem).trim(),
                zproduct: _safeStr(oItem.Product).trim(),
                zproduct_desc: _safeStr(oItem.ProductDesc),
                zquantity: _toNumber(oItem.Quantity),
                zbaseunit: _safeStr(oItem.UoM).trim(),
                zcif_int_price: _toNumber(oItem.CIFInt),
                zfob_int_price: _toNumber(oItem.FOBInt),
                zcif_indo_price: _toNumber(oItem.CIFIndo),
                zfob_indo_price: _toNumber(oItem.FOBIndo),
                zcurrency: _safeStr(oItem.Currency).trim(),
                zref_po_country: _safeStr(oItem.POCountry).trim(),
                zconsealtara: _safeStr(oItem.ConSealTara).trim()
            };
        });

        return {
            zdoc_number_ci_indo: sDocIndo,
            zdoc_date_ci_indo: _formatDats(oData.DocumentDate),
            zdoc_number_ci_int: _safeStr(oData.zdoc_number_ci_int).trim(),
            zsoldtoparty: _safeStr(oData.soldToParty).trim(),
            zshiptoparty: _safeStr(oData.shipToParty).trim(),
            zcont_type: _safeStr(oData.cont_type).trim(),
            zcont_seal_1: _safeStr(oData.cont1),
            zcont_seal_2: _safeStr(oData.cont2),
            zheader_note: _safeStr(oData.header),
            zfooter_note: _safeStr(oData.footer),
            zfooter_note_pl: _safeStr(oData.footerPL),
            _Items: aDeepItems
        };
    }

    var oPopupController = {
        onSaveCustomPopup: function () {
            var oModel = _oDialog && _oDialog.getModel("popupModel");
            var oData = oModel ? oModel.getData() : {};

            if (!_oODataModel || !_oTargetContext) {
                MessageBox.error("Context atau OData model tidak ditemukan untuk menjalankan action createData.");
                return;
            }

            var sNamespace = _getServiceNamespace(_oODataModel);
            var sActionName = sNamespace + ".createData";
            var oDeepParam = _buildDeepHeaderParameter(oData);

            _oDialog.setBusy(true);

            var oActionPromise;
            if (_oEditFlow && typeof _oEditFlow.invokeAction === "function") {
                oActionPromise = _oEditFlow.invokeAction(sActionName, {
                    contexts: [_oTargetContext],
                    model: _oODataModel,
                    parameterValues: [
                        {
                            name: "ztest_sd_popup_header",
                            value: oDeepParam
                        }
                    ],
                    skipParameterDialog: true
                });
            } else {
                var sActionPath = _oTargetContext.getPath() + "/" + sActionName + "(...)";
                var oActionBinding = _oODataModel.bindContext(sActionPath, _oTargetContext);
                oActionBinding.setParameter("ztest_sd_popup_header", oDeepParam);
                oActionPromise = oActionBinding.execute();
            }

            Promise.resolve(oActionPromise).then(function () {
                _oDialog.setBusy(false);
                MessageToast.show("Data berhasil diproses melalui action createData.");
                _oODataModel.refresh();
                if (_oDialog) {
                    _oDialog.close();
                }
            }).catch(function (oError) {
                _oDialog.setBusy(false);
                console.error("Gagal menjalankan action createData:", oError);
                MessageBox.error(
                    (oError && oError.message) || "Terjadi kesalahan saat memanggil action createData."
                );
            });
        },

        onDeleteCustomPopup: function () {
            var oModel = _oDialog && _oDialog.getModel("popupModel");
            var oData = oModel ? oModel.getData() : {};

            MessageBox.confirm(
                "Apakah Anda yakin ingin menghapus data ini?",
                {
                    title: "Konfirmasi Hapus",
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    emphasizedAction: MessageBox.Action.NO,
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.YES) {
                            console.log("Data yang akan dihapus:", oData);
                            MessageToast.show("Menghapus data...");
                            if (_oDialog) {
                                _oDialog.close();
                            }
                        }
                    }
                }
            );
        },

        onDeleteItemRow: function (oEvent) {
            var oSource = oEvent.getSource();
            var oBindingCtx = oSource && oSource.getBindingContext("popupModel");
            if (!oBindingCtx) {
                return;
            }

            var iIndex = parseInt(oBindingCtx.getPath().split("/").pop(), 10);
            var oModel = _oDialog && _oDialog.getModel("popupModel");
            var aItems = oModel ? (oModel.getProperty("/items") || []).slice() : [];

            if (!isNaN(iIndex) && iIndex >= 0 && iIndex < aItems.length) {
                aItems.splice(iIndex, 1);
                oModel.setProperty("/items", aItems);
                MessageToast.show("Baris item dihapus dari daftar.");
            }
        },

        onCloseCustomPopup: function () {
            if (_oDialog) {
                _oDialog.close();
            }
        }
    };

    function _buildOrFilter(aFilters) {
        if (!aFilters || aFilters.length === 0) {
            return null;
        }
        return aFilters.length > 1
            ? new Filter({ filters: aFilters, and: false })
            : aFilters[0];
    }

    function _hasValue(vVal) {
        if (vVal === null || vVal === undefined) {
            return false;
        }
        if (typeof vVal === "string") {
            return vVal.trim() !== "";
        }
        return true;
    }

    function _pickFirstValue(aSources, aFieldNames, vDefault) {
        for (var i = 0; i < aSources.length; i++) {
            var oSrc = aSources[i];
            if (!oSrc) {
                continue;
            }
            for (var j = 0; j < aFieldNames.length; j++) {
                var vVal = oSrc[aFieldNames[j]];
                if (_hasValue(vVal)) {
                    return vVal;
                }
            }
        }
        return vDefault !== undefined ? vDefault : "";
    }

    return {
        CreateData: function (oContext, aSelectedContexts) {
            var that = this;

            if (!aSelectedContexts || aSelectedContexts.length === 0) {
                MessageToast.show("Pilih minimal satu baris terlebih dahulu!");
                return;
            }

            _oODataModel = aSelectedContexts[0].getModel();
            _oTargetContext = aSelectedContexts[0];
            _oEditFlow =
                (that && that.editFlow) ||
                (that && that.getExtensionAPI && that.getExtensionAPI().editFlow) ||
                (that && that.base && that.base.getExtensionAPI && that.base.getExtensionAPI().editFlow) ||
                null;

            var oODataModel = _oODataModel;

            var aRequestPromises = aSelectedContexts.map(function (oCtx) {
                return oCtx.requestObject().catch(function () {
                    return oCtx.getObject();
                });
            });

            Promise.all(aRequestPromises).then(function (aRows) {
                var aRowFilters = aRows.map(function (oRow) {
                    var sDocNum = _safeStr(oRow.zdoc_number_ci_indo).trim();
                    var sDelivNum = _safeStr(oRow.DeliveryDocument || oRow.zdelivery_number).trim();

                    if (sDocNum) {
                        return new Filter("zdoc_number_ci_indo", FilterOperator.EQ, sDocNum);
                    }
                    if (sDelivNum) {
                        return new Filter("DeliveryDocument", FilterOperator.EQ, sDelivNum);
                    }
                    return null;
                }).filter(Boolean);

                var oCombinedFilter = _buildOrFilter(aRowFilters);

                var oItemBinding = oODataModel.bindList(
                    "/ztest_sd_i_itemchoose",
                    null,
                    null,
                    oCombinedFilter
                );

                return oItemBinding.requestContexts(0, 1000).then(function (aItemContexts) {
                    return Promise.all(aItemContexts.map(function (oItemCtx) {
                        return oItemCtx.requestObject();
                    }));
                }).then(function (aCdsItems) {
                    if (!aCdsItems || aCdsItems.length === 0) {
                        MessageBox.warning("Tidak ada data item yang ditemukan dari query.");
                        return;
                    }

                    var oUniqueShipTo = new Set(
                        aCdsItems
                            .map(function (oItem) {
                                return _safeStr(oItem.shipToParty || oItem.shiptoparty).trim();
                            })
                            .filter(Boolean)
                    );

                    if (oUniqueShipTo.size > 1) {
                        MessageBox.warning(
                            "Data hanya bisa diproses jika Ship To Party dari semua data hasil query sama."
                        );
                        return;
                    }

                    var oUniqueDocTo = new Set(
                        aCdsItems
                            .map(function (oItem) {
                                return _safeStr(oItem.zdoc_number_ci_indo).trim();
                            })
                            .filter(Boolean)
                    );

                    if (oUniqueDocTo.size > 1) {
                        MessageBox.warning(
                            "Data hanya bisa diproses jika Document dari semua data hasil query sama."
                        );
                        return;
                    }

                    var aItemsData = aCdsItems.map(function (oItem) {
                        return {
                            Delivery: oItem.DeliveryDocument || "",
                            DeliveryItem: oItem.DeliveryDocumentItem || "",
                            Product: oItem.Product || "",
                            ProductDesc: oItem.DeliveryDocumentItemText || "",
                            Quantity: oItem.OriginalDeliveryQuantity || "0.00",
                            UoM: oItem.BaseUnit || "",
                            Currency: oItem.TransactionCurrency || "",
                            CIFInt: oItem.zcif_int_price || "0.00",
                            FOBInt: oItem.zfob_int_price || "0.00",
                            CIFIndo: oItem.zcif_indo_price || "0.00",
                            FOBIndo: oItem.zfob_indo_price || "0.00",
                            POCountry: oItem.YY1_ReferenceDocument_DLI || "",
                            ConSealTara: oItem.zconsealtara || ""
                        };
                    });

                    var aPrioritizedItems = aCdsItems.slice().sort(function (a, b) {
                        var aHasDoc = _hasValue(a && a.zdoc_number_ci_indo) ? 0 : 1;
                        var bHasDoc = _hasValue(b && b.zdoc_number_ci_indo) ? 0 : 1;
                        return aHasDoc - bHasDoc;
                    });

                    var sDocDate = _pickFirstValue(aPrioritizedItems, ["zdoc_date_ci_indo", "DocumentDate"], null);
                    var oParsedDate = new Date();
                    if (sDocDate) {
                        var oTmpDate = new Date(sDocDate);
                        if (!isNaN(oTmpDate.getTime())) {
                            oParsedDate = oTmpDate;
                        }
                    }

                    var oData = {
                        zdoc_number_ci_indo: _pickFirstValue(aPrioritizedItems, ["zdoc_number_ci_indo"], ""),
                        DocumentDate: oParsedDate,
                        zdoc_number_ci_int: _pickFirstValue(aPrioritizedItems, ["zdoc_number_ci_int"], ""),
                        soldToParty: _pickFirstValue(aPrioritizedItems, ["soldToParty", "SoldToParty", "soldtoparty"], ""),
                        shipToParty: _pickFirstValue(aPrioritizedItems, ["shipToParty", "ShipToParty", "shiptoparty"], ""),
                        cont_type: _pickFirstValue(aPrioritizedItems, ["zcont_type", "cont_type"], ""),
                        cont1: _pickFirstValue(aPrioritizedItems, ["zcont_seal_1", "cont1"], ""),
                        cont2: _pickFirstValue(aPrioritizedItems, ["zcont_seal_2", "cont2"], ""),
                        header: _pickFirstValue(aPrioritizedItems, ["zheader_note", "header"], ""),
                        footer: _pickFirstValue(aPrioritizedItems, ["zfooter_note", "footer"], ""),
                        footerPL: _pickFirstValue(aPrioritizedItems, ["zfooter_note_pl", "footerPL"], ""),
                        items: aItemsData
                    };

                    var oView = that && that.getRouting && that.getRouting().getView ? that.getRouting().getView() : null;

                    if (!_oDialog) {
                        Fragment.load({
                            id: oView ? oView.getId() : undefined,
                            name: "commericalinvoicetesting.commercialinvoicetesting.ext.Fragment.CustomPopup",
                            controller: oPopupController
                        }).then(function (oDialog) {
                            _oDialog = oDialog;
                            if (oView && oView.addDependent) {
                                oView.addDependent(_oDialog);
                            }
                            _oDialog.setModel(new JSONModel(oData), "popupModel");
                            _oDialog.open();
                        }).catch(function (oError) {
                            console.error("Gagal load popup:", oError);
                            MessageBox.error("Gagal membuka popup: " + ((oError && oError.message) || ""));
                        });
                    } else {
                        _oDialog.setModel(new JSONModel(oData), "popupModel");
                        _oDialog.open();
                    }
                });
            }).catch(function (oError) {
                console.error("Gagal mengambil data OData V4:", oError);
                MessageBox.error("Terjadi kesalahan saat mengambil data detail.");
            });
        }
    };
});