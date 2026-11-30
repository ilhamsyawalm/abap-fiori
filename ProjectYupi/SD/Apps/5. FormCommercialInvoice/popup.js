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

    var oPopupController = {
        onSaveCustomPopup: function () {
            var oModel = _oDialog && _oDialog.getModel("popupModel");
            var oData = oModel ? oModel.getData() : {};

            console.log("Data popup yang akan disimpan:", oData);
            MessageToast.show("Menyimpan data...");

            // TODO: Lakukan proses simpan data ke backend RAP / Z-Table di sini

            if (_oDialog) {
                _oDialog.close();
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

            var oODataModel = aSelectedContexts[0].getModel();

            var aRequestPromises = aSelectedContexts.map(function (oCtx) {
                return oCtx.requestObject().catch(function () {
                    return oCtx.getObject();
                });
            });

            Promise.all(aRequestPromises).then(function (aRows) {
                // Bangun filter per baris:
                // - Jika zdoc_number_ci_indo terisi -> EQ zdoc_number_ci_indo
                // - Jika zdoc_number_ci_indo kosong -> EQ DeliveryDocument
                var aRowFilters = aRows.map(function (oRow) {
                    var sDocNum = String(oRow.zdoc_number_ci_indo || "").trim();
                    var sDelivNum = String(oRow.DeliveryDocument || oRow.zdelivery_number || "").trim();

                    if (sDocNum) {
                        return new Filter("zdoc_number_ci_indo", FilterOperator.EQ, sDocNum);
                    }
                    if (sDelivNum) {
                        return new Filter("DeliveryDocument", FilterOperator.EQ, sDelivNum);
                    }
                    return null;
                }).filter(Boolean);

                var oCombinedFilter = _buildOrFilter(aRowFilters);

                // Query ke Custom CDS EntitySet di OData V4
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

                    // Validasi Ship To Party berdasarkan data hasil query (aCdsItems)
                    var oUniqueShipTo = new Set(
                        aCdsItems
                            .map(function (oItem) {
                                return String(oItem.shipToParty || oItem.shiptoparty || "").trim();
                            })
                            .filter(Boolean)
                    );

                    if (oUniqueShipTo.size > 1) {
                        MessageBox.warning(
                            "Data hanya bisa diproses jika Ship To Party dari semua data hasil query sama."
                        );
                        return;
                    }

                    // Validasi Document Number berdasarkan data hasil query (aCdsItems)
                    var oUniqueDocTo = new Set(
                        aCdsItems
                            .map(function (oItem) {
                                return String(oItem.zdoc_number_ci_indo || "").trim();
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

                    // Dahulukan item hasil query yang sudah punya zdoc_number_ci_indo
                    var aPrioritizedItems = aCdsItems.slice().sort(function (a, b) {
                        var aHasDoc = _hasValue(a && a.zdoc_number_ci_indo) ? 0 : 1;
                        var bHasDoc = _hasValue(b && b.zdoc_number_ci_indo) ? 0 : 1;
                        return aHasDoc - bHasDoc;
                    });

                    var sDocDate = _pickFirstValue(aPrioritizedItems, ["zdoc_date_ci_indo", "DocumentDate"], null);

                    var oData = {
                        zdoc_number_ci_indo: _pickFirstValue(aPrioritizedItems, ["zdoc_number_ci_indo"], ""),
                        DocumentDate: sDocDate ? new Date(sDocDate) : new Date(),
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